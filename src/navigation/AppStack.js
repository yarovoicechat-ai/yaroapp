import TeamInvitationForm from '../screens/user/TeamInvitationForm';
import TeamDashboard from '../screens/user/TeamDashboard';
import React from "react";
import { createStackNavigator, TransitionPresets } from "@react-navigation/stack";
import BottomTabsNavigator from "./BottomTabsNavigator";

// user ke baaki screens
import Wallet from "../screens/user/Wallet";
import Details from "../screens/user/Details";
import Ranking from "../screens/user/Ranking";
import Level from "../screens/user/Level";
import LevelHelp from "../screens/user/LevelHelp";
import Frame from "../screens/user/Frame";
import Rules from "../screens/app/Rules";
import Withdrawal from "../screens/user/Withdrawal";
import Kyc from "../screens/user/KycVerification";
import FaceVerification from "../screens/user/FaceVerification";
import VerificationHub from "../screens/user/VerificationHub";
import IdManage from "../screens/user/IdManage";
import AboutUs from "../screens/app/AboutUs";
import ContactUs from "../screens/app/ContactUs";
import Setting from "../screens/user/Setting";
import Language from "../screens/user/Language";
import EditProfile from "../screens/user/EditProfile";
import HelpAndSupport from "../screens/app/HelpAndSupport";
import RechargeHistreoy from "../screens/user/RechargeHistreoy";
import ExchangeHistory from "../screens/user/ExchangeHistory";
import Recharge from "../screens/user/Recharge";
import ExchangeCoins from "../screens/user/ExchangeCoins";
import Notifications from "../screens/user/Notifications";
import SystemMessage from "../screens/user/SystemMessage";
import Blacklist from "../screens/user/Blacklist";
import PrivacyPolicy from "../screens/app/PrivacyPolicy";
import RefundPolicy from "../screens/app/RefundPolicy";
import TermOfUse from "../screens/app/TermOfUse";
import Message from "../screens/chats/ChatScreen";
import OneToOne from "../screens/user/OneToOne";
import Incoming from "../screens/call/callIncomingScreen";
import OutGoing from "../screens/call/callOutgoing";
import OnGoing from "../screens/call/ongoingWithGifts";
import CallHistoryScreen from "../screens/call/callHistoryScreen";
import CallsScreen from "../screens/chats/CallsScreen";
import VideoCallScreen from "../screens/call/VideoCallScreen";
import Account from "../screens/user/Account";
import MobileVerification from "../screens/auth/PhoneVerify";
import MobileOtp from "../screens/auth/PhoneVerifyOtp";
import CountrySelectionScreen from "../screens/auth/CountrySelection";
import HostApply from "../screens/app/HostApply";
import CoinHistory from "../screens/user/CoinHistory";
import Earning from "../screens/user/Earning";
import InviteEarn from "../screens/user/InviteEarn";
import HostProfile from "../screens/user/HostProfile";
import GiftsScreen from "../screens/chats/GiftsScreen";
import SystemNoticeScreen from "../screens/chats/SystemNoticeScreen";
import AgencyDetails from "../screens/user/AgencyDetails";
import AgencyDashboard from "../screens/user/AgencyDashboard";
import CoinSellerScreen from "../screens/user/CoinSellerScreen";
import OfflineCoinSellersScreen from "../screens/user/OfflineCoinSellersScreen";
import AgencyCenterScreen from "../screens/user/AgencyCenterScreen";
import JoinAgencyScreen from "../screens/user/JoinAgencyScreen";
import ChangeAgencyScreen from "../screens/user/ChangeAgencyScreen";
import BecomeAgencyScreen from "../screens/user/BecomeAgencyScreen";
import AgencyPolicyRulesScreen from "../screens/user/AgencyPolicyRulesScreen";
import ApplyAgencyFormScreen from "../screens/user/ApplyAgencyFormScreen";
import HostCenterScreen from "../screens/user/HostCenterScreen";
import BDCenterScreen from "../screens/user/BDCenterScreen";
import PowerManageScreen from "../screens/user/PowerManageScreen";
import VoiceRoom from "../screens/user/VoiceRoom";
import BDDashboard from "../screens/user/BDDashboard";
import SVIP from "../screens/user/SVIP";
import KingOfKingsScreen from "../screens/user/KingOfKingsScreen";
import MyItems from "../screens/user/MyItems";
import Medal from "../screens/user/Medal";
import UserProfile from "../screens/user/UserProfile";
import Profile from "../screens/user/Profile";
import Me from "../screens/user/Me";
import FamilyScreen from "../screens/user/FamilyScreen";
import CpSpaceScreen from "../screens/user/CpSpaceScreen";

// Newly created and verified production screens
import UPIVerify from "../screens/user/UPIVerify";
import LinkAccount from "../screens/user/LinkAccount";
import SearchScreen from "../screens/user/SearchScreen";
import LiveStreamScreen from "../screens/user/LiveStreamScreen";
import LiveHistoryScreen from '../screens/user/LiveHistoryScreen';
import LiveListScreen from "../screens/user/LiveListScreen";
import ShortsFeedScreen from "../screens/user/ShortsFeedScreen";
import UploadShortScreen from "../screens/user/UploadShortScreen";
import StoreScreen from "../screens/user/StoreScreen";
import FollowersScreen from "../screens/user/FollowersScreen";
import VisitorsScreen from "../screens/user/VisitorsScreen";
import TasksScreen from "../screens/user/TasksScreen";
import FanClubScreen from "../screens/user/FanClubScreen";
import VIPScreen from "../screens/user/VIPScreen";
import DataCenter from "../screens/user/DataCenter";
import ARFilterStudio from '../features/YaroAR/screens/ARFilterStudio';
import GreedyKingScreen from '../screens/games/GreedyKingScreen';
import RewardAssistantScreen from '../screens/chats/RewardAssistantScreen';
import AllRewardsScreen from '../screens/chats/AllRewardsScreen';
import YaroOfficialScreen from '../screens/chats/YaroOfficialScreen';
import EventScreen from '../screens/chats/EventScreen';
import EventHubScreen from '../screens/chats/EventHubScreen';
import SeasonalEventScreen from '../screens/chats/SeasonalEventScreen';
import TeamBlackScreen from '../screens/chats/TeamBlackScreen';
import FriendsScreen from '../screens/chats/FriendsScreen';

const Stack = createStackNavigator();

export default function AppStack() {
  return (
    <Stack.Navigator
      detachInactiveScreens={true}
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true,
        ...TransitionPresets.SlideFromRightIOS,
        cardStyle: { backgroundColor: '#FFFFFF' },
      }}
    >
      <Stack.Screen name="MainTabs" component={BottomTabsNavigator} />
      <Stack.Screen name="Wallet" component={Wallet} />
      <Stack.Screen name="Details" component={Details} />
      <Stack.Screen name="TransactionDetails" component={Details} />
      <Stack.Screen name="Ranking" component={Ranking} />
      <Stack.Screen name="Level" component={Level} />
      <Stack.Screen name="LevelHelp" component={LevelHelp} />
      <Stack.Screen name="Frame" component={Frame} />
      <Stack.Screen name="Rules" component={Rules} />
      <Stack.Screen name="Withdrawal" component={Withdrawal} />
      <Stack.Screen name="Kyc" component={Kyc} />
      <Stack.Screen name="FaceVerification" component={FaceVerification} />
      <Stack.Screen name="VerificationHub" component={VerificationHub} />
      <Stack.Screen name="IdManage" component={IdManage} />
      <Stack.Screen name="AboutUs" component={AboutUs} />
      <Stack.Screen name="ContactUs" component={ContactUs} />
      <Stack.Screen name="Setting" component={Setting} />
      <Stack.Screen name="Language" component={Language} />
      <Stack.Screen name="EditProfile" component={EditProfile} />
      <Stack.Screen name="HelpAndSupport" component={HelpAndSupport} />
      <Stack.Screen name="RechargeHistreoy" component={RechargeHistreoy} />
      <Stack.Screen name="ExchangeHistory" component={ExchangeHistory} />
      <Stack.Screen name="Recharge" component={Wallet} />
      <Stack.Screen name="Blacklist" component={Blacklist} />
      <Stack.Screen name="Notifications" component={Notifications} />
      <Stack.Screen name="SystemMessage" component={SystemMessage} />
      <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicy} />
      <Stack.Screen name="RefundPolicy" component={RefundPolicy} />
      <Stack.Screen name="TermOfUse" component={TermOfUse} />
      <Stack.Screen name="Chat" component={Message} />
      <Stack.Screen name="Message" component={Message} />
      <Stack.Screen name="Account" component={Account} />
      <Stack.Screen name="MobileVerify" component={MobileVerification} />
      <Stack.Screen name="MobileVerifyOtp" component={MobileOtp} />
      <Stack.Screen name="CountrySelection" component={CountrySelectionScreen} />
      <Stack.Screen name="HostApply" component={HostApply} />
      <Stack.Screen name="CoinHistory" component={CoinHistory} />
      <Stack.Screen name="HostProfile" component={HostProfile} />
      <Stack.Screen name="UserProfile" component={UserProfile} />
      <Stack.Screen name="Profile" component={Profile} />
      <Stack.Screen name="Me" component={Me} />
      <Stack.Screen name="Family" component={FamilyScreen} />
      <Stack.Screen name="FamilyScreen" component={FamilyScreen} />
      <Stack.Screen name="CpSpace" component={CpSpaceScreen} />
      <Stack.Screen name="CpSpaceScreen" component={CpSpaceScreen} />
      <Stack.Screen name="CPSpace" component={CpSpaceScreen} />
      <Stack.Screen name="Earning" component={Earning} />
      <Stack.Screen name="ExchangeCoins" component={ExchangeCoins} />
      <Stack.Screen name="InviteEarn" component={InviteEarn} />
      <Stack.Screen name="GiftsScreen" component={GiftsScreen} />
      <Stack.Screen name="SystemNoticeScreen" component={SystemNoticeScreen} />
      <Stack.Screen name="AgencyDetails" component={AgencyDetails} />
      <Stack.Screen name="TeamDashboard" component={TeamDashboard} options={{ cardStyle: { backgroundColor: '#0B0F19' } }} />
      <Stack.Screen name="TeamInvitationForm" component={TeamInvitationForm} />
      <Stack.Screen name="AgencyDashboard" component={AgencyDashboard} />
      <Stack.Screen name="CoinSeller" component={CoinSellerScreen} />
      <Stack.Screen name="AgencyCenter" component={AgencyCenterScreen} options={{ cardStyle: { backgroundColor: '#F4F6F9' } }} />
      <Stack.Screen name="JoinAgency" component={JoinAgencyScreen} />
      <Stack.Screen name="ChangeAgency" component={ChangeAgencyScreen} />
      <Stack.Screen name="BecomeAgency" component={BecomeAgencyScreen} />
      <Stack.Screen name="AgencyPolicyRules" component={AgencyPolicyRulesScreen} />
      <Stack.Screen name="ApplyAgencyForm" component={ApplyAgencyFormScreen} />
      <Stack.Screen name="HostCenter" component={HostCenterScreen} options={{ cardStyle: { backgroundColor: '#F4F6F9' } }} />
      <Stack.Screen name="BDCenter" component={BDCenterScreen} options={{ cardStyle: { backgroundColor: '#F4F6F9' } }} />
      <Stack.Screen name="PowerManage" component={PowerManageScreen} options={{ cardStyle: { backgroundColor: '#070B14' } }} />
      <Stack.Screen name="VoiceRoom" component={VoiceRoom} options={{ cardStyle: { backgroundColor: '#0C0806' } }} />
      <Stack.Screen name="BDDashboard" component={BDDashboard} />
      <Stack.Screen name="SVIP" component={SVIP} />
      <Stack.Screen name="KingOfKings" component={KingOfKingsScreen} />
      <Stack.Screen name="MyItems" component={MyItems} />
      <Stack.Screen name="Medal" component={Medal} />

      {/* Newly registered routes */}
      <Stack.Screen name="UPIVerify" component={UPIVerify} />
      <Stack.Screen name="LinkAccount" component={LinkAccount} />
      <Stack.Screen name="Search" component={SearchScreen} />
      <Stack.Screen name="LiveStream" component={LiveStreamScreen} options={{ cardStyle: { backgroundColor: '#090D16' } }} />
      <Stack.Screen name="LiveList" component={LiveListScreen} />
      <Stack.Screen name="LiveHistory" component={LiveHistoryScreen} />
      <Stack.Screen name="ShortsFeed" component={ShortsFeedScreen} options={{ cardStyle: { backgroundColor: '#000000' } }} />
      <Stack.Screen name="UploadShort" component={UploadShortScreen} />
      <Stack.Screen name="Store" component={StoreScreen} />
      <Stack.Screen name="Followers" component={FollowersScreen} />
      <Stack.Screen name="Visitors" component={VisitorsScreen} />
      <Stack.Screen name="LinkPhone" component={MobileVerification} />
      <Stack.Screen name="Tasks" component={TasksScreen} />
      <Stack.Screen name="FanClub" component={FanClubScreen} />
      <Stack.Screen name="VIP" component={SVIP} />
      <Stack.Screen name="BeansHistory" component={CoinHistory} />
      <Stack.Screen name="DataCenter" component={DataCenter} />
      <Stack.Screen name="ARFilterStudio" component={ARFilterStudio} />
      <Stack.Screen name="GreedyKing" component={GreedyKingScreen} />
      <Stack.Screen name="RewardAssistantScreen" component={RewardAssistantScreen} />
      <Stack.Screen name="AllRewardsScreen" component={AllRewardsScreen} />
      <Stack.Screen name="YaroOfficialScreen" component={YaroOfficialScreen} />
      <Stack.Screen name="EventScreen" component={EventScreen} />
      <Stack.Screen name="EventHub" component={EventHubScreen} />
      <Stack.Screen name="WinterEvent" component={SeasonalEventScreen} initialParams={{ eventType: 'winter' }} />
      <Stack.Screen name="ChristmasEvent" component={SeasonalEventScreen} initialParams={{ eventType: 'christmas' }} />
      <Stack.Screen name="TeamBlackScreen" component={TeamBlackScreen} />
      <Stack.Screen name="FriendsScreen" component={FriendsScreen} />
      <Stack.Screen name="OfflineCoinSellers" component={OfflineCoinSellersScreen} />
      <Stack.Screen name="Seller" component={OfflineCoinSellersScreen} />
      <Stack.Screen name="OfflineCoin" component={OfflineCoinSellersScreen} />
    </Stack.Navigator>
  );
}
